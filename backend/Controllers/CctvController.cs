using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1/cctv")]
public class CctvController(IOperationsService operationsService) : ControllerBase
{
    private const string ReadRoles =
        "PlatformAdmin,ShiftSupervisor,CctvEngineer,IntegrationSupport,Auditor";

    private const string OperateRoles =
        "PlatformAdmin,ShiftSupervisor,CctvEngineer,IntegrationSupport";

    [Authorize(Roles = ReadRoles)]
    [HttpGet("channels")]
    [ProducesResponseType(typeof(CctvChannelsResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CctvChannelsResponseDto>> GetChannels(
        [FromQuery] Guid? siteId,
        [FromQuery] AssetStatus? status,
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var result = await operationsService.GetCctvChannelsAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            status,
            search,
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = OperateRoles)]
    [HttpPost("channels/{id:guid}/stream-session")]
    [ProducesResponseType(typeof(CctvStreamSessionDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CctvStreamSessionDto>> RequestStreamSession(
        Guid id,
        CancellationToken cancellationToken)
    {
        var session = await operationsService.RequestCctvStreamSessionAsync(
            id,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return StatusCode(StatusCodes.Status201Created, session);
    }

    [Authorize(Roles = OperateRoles)]
    [HttpPost("channels/{id:guid}/health-check")]
    [ProducesResponseType(typeof(CctvChannelDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CctvChannelDto>> RunHealthCheck(
        Guid id,
        [FromBody] CctvHealthCheckRequest? request,
        CancellationToken cancellationToken)
    {
        var updated = await operationsService.RunCctvHealthCheckAsync(
            id,
            request ?? new CctvHealthCheckRequest(),
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(updated);
    }
}
