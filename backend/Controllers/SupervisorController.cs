using BuddyCommand.Api.DTOs.Supervisor;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin,ShiftSupervisor")]
[Route("api/v1/supervisor")]
public class SupervisorController(IIncidentsService incidentsService) : ControllerBase
{
    [HttpGet("overview")]
    [ProducesResponseType(typeof(SupervisorOverviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupervisorOverviewDto>> GetOverview(
        [FromQuery] Guid? siteId,
        [FromQuery] Guid? shiftId,
        CancellationToken cancellationToken)
    {
        var overview = await incidentsService.GetSupervisorOverviewAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            shiftId,
            cancellationToken);
        return Ok(overview);
    }
}
