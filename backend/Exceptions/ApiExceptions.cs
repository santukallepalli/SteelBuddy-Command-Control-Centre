namespace BuddyCommand.Api.Exceptions;

public abstract class ApiException(int statusCode, string message, string? details = null)
    : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string? Details { get; } = details;
}

public class ValidationException(string message, string? details = null)
    : ApiException(StatusCodes.Status400BadRequest, message, details);

public class UnauthorizedAppException(string message, string? details = null)
    : ApiException(StatusCodes.Status401Unauthorized, message, details);

public class ForbiddenException(string message, string? details = null)
    : ApiException(StatusCodes.Status403Forbidden, message, details);

public class NotFoundException(string message, string? details = null)
    : ApiException(StatusCodes.Status404NotFound, message, details);

public class ConflictException(string message, string? details = null)
    : ApiException(StatusCodes.Status409Conflict, message, details);
