import polars as pl

from app.modules.data_engineering.data_deduplication.service import deduplicate, summarize

LINE_MAPPING = {
    "customer": "customer_external_id",
    "order": "order_external_id",
    "sku": "sku",
    "email": "email",
    "qty": "quantity",
}


def test_duplicate_order_lines_keep_the_most_complete_row() -> None:
    frame = pl.DataFrame(
        {
            "customer": ["C1", "C1", "C1", "C2"],
            "order": ["O1", "O1", "O1", "O2"],
            "sku": ["SKU1", "SKU1", "SKU2", "SKU1"],
            "email": [None, "c1@example.com", "c1@example.com", None],
            "qty": [2, 2, 1, 1],
        }
    )

    result, report = deduplicate(frame, LINE_MAPPING)

    assert result.rows() == [
        ("C1", "O1", "SKU1", "c1@example.com", 2),
        ("C1", "O1", "SKU2", "c1@example.com", 1),
        ("C2", "O2", "SKU1", None, 1),
    ]
    assert (report.key, report.rows_in, report.kept, report.removed, report.unkeyed) == (
        ["order_external_id", "sku"], 4, 3, 1, 0,
    )
    # The removed row had the same quantity: nothing was lost, so no conflict.
    assert (report.conflicts, report.conflict_samples) == (0, [])


AMOUNT_MAPPING = {
    "order": "order_external_id",
    "sku": "sku",
    "email": "email",
    "qty": "quantity",
    "price": "unit_price",
    "total": "total_amount",
}


def test_conflicting_duplicate_lines_are_reported_not_merged() -> None:
    frame = pl.DataFrame(
        {
            "order": ["O1", "O1", "O1", "O2", "O2"],
            "sku": ["S1", "S1", "S1", "S1", "S1"],
            "email": ["a@x.co", None, None, "b@x.co", None],
            "qty": [2, 3, 2, 1, 1],
            "price": [10.0, 10.0, 12.5, 5.0, 5.0],
            "total": [20.0, 30.0, 25.0, 5.0, 5.0],
        }
    )

    result, report = deduplicate(frame, AMOUNT_MAPPING)

    assert result.rows() == [("O1", "S1", "a@x.co", 2, 10.0, 20.0), ("O2", "S1", "b@x.co", 1, 5.0, 5.0)]
    assert (report.removed, report.conflicts) == (3, 1)
    assert report.to_dict()["conflict_samples"] == [
        {
            "key": ["O1", "S1"],
            "fields": ["quantity", "total_amount", "unit_price"],
            "kept": {"quantity": 2, "unit_price": 10.0, "total_amount": 20.0},
            "removed": [
                {"quantity": 3, "unit_price": 10.0, "total_amount": 30.0},
                {"quantity": 2, "unit_price": 12.5, "total_amount": 25.0},
            ],
        }
    ]


def test_missing_values_only_conflict_when_the_kept_row_lacks_them() -> None:
    frame = pl.DataFrame(
        {
            "order": ["O1", "O1", "O2", "O2"],
            "sku": ["S1", "S1", "S1", "S1"],
            "email": ["a@x.co", None, "b@x.co", None],
            "qty": [2, None, None, 4],
        }
    )

    _, report = deduplicate(frame, {"order": "order_external_id", "sku": "sku", "email": "email", "qty": "quantity"})

    # O1: removed row has no quantity -> nothing lost. O2: kept row has none, removed has 4 -> lost.
    assert report.conflicts == 1
    assert [sample.key for sample in report.conflict_samples] == [["O2", "S1"]]
    assert report.conflict_samples[0].kept == {"quantity": None}
    assert report.conflict_samples[0].removed == [{"quantity": 4}]


def test_conflict_samples_are_capped_but_counted() -> None:
    orders = [f"O{index}" for index in range(25)]
    frame = pl.DataFrame({"order": orders * 2, "qty": [1] * 25 + [2] * 25})

    _, report = deduplicate(frame, {"order": "order_external_id", "qty": "quantity"})

    assert report.conflicts == 25
    assert len(report.conflict_samples) == 20
    assert report.conflict_samples[0].key == ["O0"]


def test_without_amount_columns_there_are_no_conflicts() -> None:
    frame = pl.DataFrame({"order": ["O1", "O1"], "note": ["a", "b"]})

    _, report = deduplicate(frame, {"order": "order_external_id", "note": "category"})

    assert (report.removed, report.conflicts) == (1, 0)


def test_ties_keep_the_first_occurrence() -> None:
    frame = pl.DataFrame({"order": ["O1", "O1"], "qty": [1, 5]})

    result, report = deduplicate(frame, {"order": "order_external_id", "qty": "quantity"})

    assert result["qty"].to_list() == [1]
    assert report.key == ["order_external_id"]
    assert report.removed == 1


def test_product_external_id_takes_precedence_over_sku() -> None:
    frame = pl.DataFrame({"order": ["O1", "O1"], "product": ["P1", "P2"], "sku": ["SAME", "SAME"]})
    mapping = {"order": "order_external_id", "product": "product_external_id", "sku": "sku"}

    result, report = deduplicate(frame, mapping)

    assert report.key == ["order_external_id", "product_external_id"]
    assert result.height == 2


def test_rows_with_incomplete_key_are_kept_and_counted() -> None:
    frame = pl.DataFrame({"order": ["O1", None, None, "O1"], "sku": ["S1", "S1", "S1", None]})

    result, report = deduplicate(frame, {"order": "order_external_id", "sku": "sku"})

    assert result.height == 4
    assert (report.kept, report.removed, report.unkeyed) == (4, 0, 3)


def test_customers_sharing_an_email_are_flagged_not_merged() -> None:
    frame = pl.DataFrame(
        {
            "customer": ["C1", "C2", "C3", "C1", "C4"],
            "order": ["O1", "O2", "O3", "O4", "O5"],
            "sku": ["S1", "S1", "S1", "S1", "S1"],
            "email": ["shared@example.com", "Shared@Example.com", "solo@example.com", "shared@example.com", None],
            "qty": [1, 1, 1, 1, 1],
        }
    )

    result, report = deduplicate(frame, LINE_MAPPING)

    assert result.height == 5
    assert result["customer"].to_list() == ["C1", "C2", "C3", "C1", "C4"]
    assert report.flagged == 2
    assert report.to_dict()["flagged_groups"] == [
        {"email": "shared@example.com", "customer_external_ids": ["C1", "C2"]}
    ]


def test_without_order_key_nothing_is_removed() -> None:
    frame = pl.DataFrame({"customer": ["C1", "C1"], "sku": ["S1", "S1"]})

    result, report = deduplicate(frame, {"customer": "customer_external_id", "sku": "sku"})

    assert result.equals(frame)
    assert (report.key, report.removed, report.unkeyed) == ([], 0, 0)


def test_empty_frame() -> None:
    frame = pl.DataFrame(
        {name: pl.Series([], dtype=pl.String) for name in ("customer", "order", "sku", "email")}
        | {"qty": pl.Series([], dtype=pl.Int64)}
    )

    result, report = deduplicate(frame, LINE_MAPPING)

    assert result.height == 0
    assert (report.rows_in, report.kept, report.removed, report.flagged) == (0, 0, 0, 0)


def test_summary_totals_add_up_across_sheets() -> None:
    mapping = {"order": "order_external_id"}
    _, first = deduplicate(pl.DataFrame({"order": ["O1", "O1"]}), mapping)
    _, second = deduplicate(pl.DataFrame({"order": ["O2", "O3"]}), mapping)

    summary = summarize({"A": first, "B": second})

    assert summary["totals"] == {
        "rows_in": 4, "kept": 3, "removed": 1, "unkeyed": 0, "flagged": 0, "conflicts": 0,
    }
    assert summary["sheets"]["A"]["key"] == ["order_external_id"]


def test_workbook_reports_keys_repeated_across_sheets_with_the_same_key() -> None:
    from app.modules.data_engineering.data_deduplication.service import check_workbook

    report = check_workbook(
        {
            "January": pl.DataFrame({"order_external_id": ["O1", "O2"], "sku": ["S1", "S1"]}),
            "February": pl.DataFrame({"order_external_id": ["O1", "O3"], "sku": ["S1", "S1"]}),
            "Orders": pl.DataFrame({"order_external_id": ["O1"]}),
        }
    )

    # "Orders" uses a different key (order only), so repeating O1 there is expected.
    assert report.cross_sheet_duplicates == 1
    assert report.to_dict()["cross_sheet_samples"] == [
        {"key": ["order_external_id", "sku"], "values": ["O1", "S1"], "sheets": ["January", "February"]}
    ]


def test_workbook_flags_customers_sharing_an_email_across_sheets() -> None:
    from app.modules.data_engineering.data_deduplication.service import check_workbook

    report = check_workbook(
        {
            "A": pl.DataFrame({"customer_external_id": ["C1"], "email": ["same@example.com"]}),
            "B": pl.DataFrame({"customer_external_id": ["C2"], "email": ["SAME@example.com "]}),
            "C": pl.DataFrame({"customer_external_id": ["C3"], "email": ["other@example.com"]}),
        }
    )

    assert report.flagged == 2
    assert report.to_dict()["flagged_groups"] == [
        {"email": "same@example.com", "customer_external_ids": ["C1", "C2"], "sheets": ["A", "B"]}
    ]
    assert report.cross_sheet_duplicates == 0


def test_workbook_check_handles_sheets_without_keys() -> None:
    from app.modules.data_engineering.data_deduplication.service import check_workbook

    report = check_workbook({"Notes": pl.DataFrame({"comment": ["x"]})})

    assert (report.sheets_compared, report.cross_sheet_duplicates, report.flagged) == (1, 0, 0)
