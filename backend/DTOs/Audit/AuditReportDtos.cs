using BuddyCommand.Api.DTOs.Operations;

namespace BuddyCommand.Api.DTOs.Audit;

public record OperationsReportKpisDto(
    int ActiveShifts,
    int TotalDutiesInScope,
    int CoveredDuties,
    double ShiftCoveragePercent,
    int AcceptedHandovers,
    double HandoverAcceptancePercent,
    double? AvgAckMinutes,
    double? AvgResolutionMinutes,
    int TotalIncidents,
    int OpenIncidents,
    int OverdueIncidents,
    int TotalSources,
    int OnlineSources,
    double SourceUptimePercent,
    int StaleSources);

public record OperationsReportResponseDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    Guid? SiteId,
    string SiteScopeLabel,
    IReadOnlyList<OperationsSiteOptionDto> Sites,
    OperationsReportKpisDto Kpis);

public record AuditLogItemDto(
    Guid Id,
    Guid? UserId,
    string? ActorName,
    string? ActorEmail,
    string Action,
    string ResourceType,
    string ResourceId,
    string DetailsJson,
    DateTimeOffset CreatedAt);

public record AuditLogFilterOptionsDto(
    IReadOnlyList<string> Actions,
    IReadOnlyList<string> ResourceTypes);

public record PagedAuditLogsResponseDto(
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages,
    AuditLogFilterOptionsDto Filters,
    IReadOnlyList<AuditLogItemDto> Items);
