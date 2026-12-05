from datetime import date

import polars as pl

from app.modules.data_engineering.data_normalization.service import (
    RULES,
    NormalizationConfig,
    normalize_frame,
    summarize,
)


def _single(values, target: str, dtype=pl.String, config: NormalizationConfig | None = None):
    frame = pl.DataFrame({"source": pl.Series(values, dtype=dtype)})
    args = (frame, {"source": target}) + ((config,) if config else ())
    normalized, report = normalize_frame(*args)
    return normalized["source"], report.to_dict()


def test_emails_are_trimmed_and_lowercased() -> None:
    values, report = _single(["  John.DOE@Example.COM ", "already@ok.com", "not-an-email", None], "email")

    assert values.to_list() == ["john.doe@example.com", "already@ok.com", "not-an-email", None]
    assert report["email"] == {"changed": 1, "failed": 1}


def test_phones_keep_digits_and_leading_plus() -> None:
    values, report = _single(
        ["+33 6 12-34-56-78", "(06) 12 34 56 78", "0612345678", "abc", "12", None], "phone"
    )

    assert values.to_list() == ["+33612345678", "0612345678", "0612345678", "abc", "12", None]
    assert report["phone"] == {"changed": 2, "failed": 2}


def test_order_status_vocabulary_is_unified() -> None:
    values, report = _single(
        ["completed", "Canceled", "in_progress", "LIVRÉE", "COMPLETED", " annulée ", "weird", None],
        "status",
    )

    assert values.to_list() == [
        "COMPLETED", "CANCELLED", "PROCESSING", "COMPLETED", "COMPLETED", "CANCELLED", "weird", None,
    ]
    assert report["status"] == {"changed": 5, "failed": 1}


def test_names_are_title_cased_without_breaking_mixed_case() -> None:
    values, report = _single(["JOHN DOE", "mary  ann", "McDonald", "  jean-pierre dupont "], "name")

    assert values.to_list() == ["John Doe", "Mary Ann", "McDonald", "Jean-Pierre Dupont"]
    assert report["name"] == {"changed": 3, "failed": 0}


def test_mixed_case_names_can_be_title_cased_by_configuration() -> None:
    values, _ = _single(["McDonald"], "name", config=NormalizationConfig(title_case_mixed_case_names=True))

    assert values.to_list() == ["Mcdonald"]


def test_mixed_date_formats_are_parsed() -> None:
    values, report = _single(
        ["2024-01-05", "05/01/2024", "06-01-2024", "31/02/2024", "not-a-date", "", " 2024-01-07 ", None],
        "order_date",
    )

    assert values.dtype == pl.Date
    assert values.to_list() == [
        date(2024, 1, 5), date(2024, 1, 5), date(2024, 1, 6), None, None, None, date(2024, 1, 7), None,
    ]
    assert report["date"] == {"changed": 2, "failed": 2}


def test_registration_date_uses_the_same_rule() -> None:
    values, report = _single(["15/03/2023"], "registration_date")

    assert values.to_list() == [date(2023, 3, 15)]
    assert report["date"] == {"changed": 1, "failed": 0}


def test_date_formats_are_configurable() -> None:
    values, report = _single(
        ["2024/01/05", "05/01/2024"], "order_date", config=NormalizationConfig(date_formats=("%Y/%m/%d",))
    )

    assert values.to_list() == [date(2024, 1, 5), None]
    assert report["date"] == {"changed": 0, "failed": 1}


def test_status_synonyms_are_configurable() -> None:
    values, report = _single(
        ["ok", "completed"], "status", config=NormalizationConfig(status_synonyms={"ok": "COMPLETED"})
    )

    assert values.to_list() == ["COMPLETED", "completed"]
    assert report["status"] == {"changed": 1, "failed": 1}


def test_unmapped_and_non_string_columns_are_untouched() -> None:
    frame = pl.DataFrame(
        {
            "notes": ["SHOUT@EXAMPLE.COM"],
            "phone": [612345678],
            "order_date": [date(2024, 1, 5)],
        }
    )

    normalized, report = normalize_frame(frame, {"phone": "phone", "order_date": "order_date"})

    assert normalized.equals(frame)
    assert all(counts == {"changed": 0, "failed": 0} for counts in report.to_dict().values())


def test_empty_frame_reports_every_rule_with_zero_counts() -> None:
    frame = pl.DataFrame(
        {"email": pl.Series([], dtype=pl.String), "order_date": pl.Series([], dtype=pl.String)}
    )

    normalized, report = normalize_frame(frame, {"email": "email", "order_date": "order_date"})

    assert normalized.height == 0
    assert set(report.to_dict()) == set(RULES)
    assert all(counts == {"changed": 0, "failed": 0} for counts in report.to_dict().values())


def test_summary_totals_add_up_across_sheets() -> None:
    _, first = normalize_frame(pl.DataFrame({"e": ["A@B.CO"]}), {"e": "email"})
    _, second = normalize_frame(pl.DataFrame({"e": ["C@D.CO", "bad"]}), {"e": "email"})

    summary = summarize({"Orders": first, "Customers": second})

    assert summary["sheets"]["Orders"]["email"] == {"changed": 1, "failed": 0}
    assert summary["totals"]["email"] == {"changed": 2, "failed": 1}
    assert summary["totals"]["phone"] == {"changed": 0, "failed": 0}


def test_phones_can_be_written_in_international_form() -> None:
    values, report = _single(
        ["0612345678", "+212 6 12 34 56 78", "00212612345678", "612345678", "abc"],
        "phone",
        config=NormalizationConfig(phone_country_code="212"),
    )

    assert values.to_list() == ["+212612345678", "+212612345678", "+212612345678", "612345678", "abc"]
    # "612345678" has no trunk zero or prefix, so it is left as it is.
    assert report["phone"] == {"changed": 3, "failed": 1}


def test_workspace_settings_extend_the_defaults() -> None:
    from app.modules.data_engineering.data_normalization.service import config_from_settings

    config = config_from_settings(
        {
            "status_synonyms": {"Livraison_OK": "COMPLETED", "bogus": "NOT_A_STATUS"},
            "min_phone_digits": 8,
            "phone_country_code": "33",
        }
    )

    assert config.status_synonyms["livraison ok"] == "COMPLETED"
    assert config.status_synonyms["annulée"] == "CANCELLED"
    assert "bogus" not in config.status_synonyms
    assert (config.min_phone_digits, config.phone_country_code) == (8, "33")
    assert config.title_case_mixed_case_names is False
    values, _ = _single(["Livraison-OK"], "status", config=config)
    assert values.to_list() == ["COMPLETED"]


def test_missing_workspace_settings_give_the_default_config() -> None:
    from app.modules.data_engineering.data_normalization.service import DEFAULT_CONFIG, config_from_settings

    assert config_from_settings(None) == DEFAULT_CONFIG
    assert config_from_settings({}) == DEFAULT_CONFIG
