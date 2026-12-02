using BuddyCommand.Api.DTOs.Health;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin,ShiftSupervisor,IntegrationSupport")]
[Route("api/v1/health")]
public class HealthController(IHealthService healthService) : ControllerBase
{
    [HttpGet("sources")]
    [ProducesResponseType(typeof(HealthSourcesResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<HealthSourcesResponseDto>> GetSources(
        [FromQuery] Guid? siteId,
        [FromQuery] AssetStatus? status,
        [FromQuery] bool staleOnly = false,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var response = await healthService.GetSourcesHealthAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            status,
            staleOnly,
            search,
            cancellationToken);
        return Ok(response);
    }

    [HttpPost("sources/{id:guid}/retry")]
    [ProducesResponseType(typeof(RetrySourceHealthResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<RetrySourceHealthResultDto>> RetrySource(
        Guid id,
        [FromBody] RetrySourceHealthRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await healthService.RetrySourceAsync(
            id,
            request ?? new RetrySourceHealthRequest(),
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(result);
    }
}
