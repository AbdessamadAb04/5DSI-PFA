from app.etl.transform import suggest_mapping, suggest_mapping_with_confidence


def suggest(column_name: str, inferred_type: str) -> list[str]:
    return suggest_mapping(column_name, inferred_type)


def suggest_with_confidence(
    column_name: str,
    inferred_type: str,
    sample_values: list[str] | None = None,
) -> dict[str, float]:
    return suggest_mapping_with_confidence(column_name, inferred_type, sample_values)
