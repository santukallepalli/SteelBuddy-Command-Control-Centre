using BuddyCommand.Api.DTOs.Audit;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin,ShiftSupervisor,Auditor")]
[Route("api/v1")]
public class ReportsAuditController(IReportsAuditService reportsAuditService) : ControllerBase
{
    [HttpGet("reports/operations")]
    [ProducesResponseType(typeof(OperationsReportResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<OperationsReportResponseDto>> GetOperationsReport(
        [FromQuery] Guid? siteId,
        CancellationToken cancellationToken)
    {
        var report = await reportsAuditService.GetOperationsReportAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            cancellationToken);
        return Ok(report);
    }

    [HttpGet("audit-logs")]
    [ProducesResponseType(typeof(PagedAuditLogsResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedAuditLogsResponseDto>> GetAuditLogs(
        [FromQuery] string? action,
        [FromQuery] string? resourceType,
        [FromQuery] string? search,
        [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken cancellationToken = default)
    {
        var logs = await reportsAuditService.GetAuditLogsAsync(
            UserAccessHelper.GetRequiredUserId(User),
            action,
            resourceType,
            search,
            fromUtc,
            toUtc,
            page,
            pageSize,
            cancellationToken);
        return Ok(logs);
    }
}
