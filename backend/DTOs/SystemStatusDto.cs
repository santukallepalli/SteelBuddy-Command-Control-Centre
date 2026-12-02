namespace BuddyCommand.Api.DTOs;

public record SystemCountsDto(
    int Sites,
    int Users,
    int Roles,
    int Shifts,
    int Assets,
    int VehiclesTrips,
    int ActiveAlerts,
    int TotalIncidents,
    int WallLayouts,
    int AuditLogs);

public record SystemStatusDto(
    string ApiStatus,
    string DatabaseStatus,
    string? DatabaseVersion,
    DateTimeOffset CheckedAt,
    SystemCountsDto Counts);

public record DatabaseUnreachableDto(
    string Status,
    string Error,
    DateTimeOffset CheckedAt);

public record ApiErrorResponse(
    string Error,
    string? Details,
    DateTimeOffset Timestamp);
