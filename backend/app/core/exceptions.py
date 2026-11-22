class ApplicationError(Exception):
    """Base exception for expected application failures."""

    def __init__(self, message: str, code: str = "APPLICATION_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.code = code


class ResourceNotFoundError(ApplicationError):
    def __init__(self, resource: str) -> None:
        super().__init__(f"{resource} was not found.", "RESOURCE_NOT_FOUND")
