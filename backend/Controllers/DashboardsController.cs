using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1/dashboards")]
public class DashboardsController(IOperationsService operationsService) : ControllerBase
{
    private const string ReadRoles =
        "PlatformAdmin,ShiftSupervisor,DashboardEngineer,IntegrationSupport,Auditor";

    private const string OperateRoles =
        "PlatformAdmin,ShiftSupervisor,DashboardEngineer,IntegrationSupport";

    [Authorize(Roles = ReadRoles)]
    [HttpGet]
    [ProducesResponseType(typeof(DashboardsCatalogueResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardsCatalogueResponseDto>> GetDashboards(
        [FromQuery] Guid? siteId,
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var result = await operationsService.GetDashboardsAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            search,
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = OperateRoles)]
    [HttpPost("{id:guid}/refresh-check")]
    [ProducesResponseType(typeof(DashboardReportDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardReportDto>> RunRefreshCheck(
        Guid id,
        [FromBody] DashboardRefreshCheckRequest? request,
        CancellationToken cancellationToken)
    {
        var updated = await operationsService.RunDashboardRefreshCheckAsync(
            id,
            request ?? new DashboardRefreshCheckRequest(),
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(updated);
    }
}
