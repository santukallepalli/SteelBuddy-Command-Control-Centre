using BuddyCommand.Api.DTOs.Wall;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1/wall")]
public class WallController(IWallService wallService) : ControllerBase
{
    private const string WallReadRoles = "WallDisplay,ShiftSupervisor,PlatformAdmin";
    private const string WallManageRoles = "ShiftSupervisor,PlatformAdmin";

    [Authorize(Roles = WallReadRoles)]
    [HttpGet("state")]
    [ProducesResponseType(typeof(WallStateDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<WallStateDto>> GetState(
        [FromQuery] Guid? siteId,
        CancellationToken cancellationToken)
    {
        var sanitizeAuthor = !(User.IsInRole("PlatformAdmin") || User.IsInRole("ShiftSupervisor"));
        var state = await wallService.GetWallStateAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            sanitizeAuthor,
            cancellationToken);
        return Ok(state);
    }

    [Authorize(Roles = WallManageRoles)]
    [HttpGet("layouts")]
    [ProducesResponseType(typeof(IReadOnlyList<WallLayoutDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<WallLayoutDto>>> GetLayouts(
        [FromQuery] Guid? siteId,
        CancellationToken cancellationToken)
    {
        var layouts = await wallService.GetWallLayoutsAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            cancellationToken);
        return Ok(layouts);
    }

    [Authorize(Roles = WallManageRoles)]
    [HttpPost("layouts")]
    [ProducesResponseType(typeof(WallLayoutDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<WallLayoutDto>> CreateLayout(
        [FromBody] CreateWallLayoutRequest request,
        CancellationToken cancellationToken)
    {
        var created = await wallService.CreateWallLayoutAsync(
            request,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Roles = WallManageRoles)]
    [HttpPost("layouts/{id:guid}/publish")]
    [ProducesResponseType(typeof(WallLayoutDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<WallLayoutDto>> PublishLayout(
        Guid id,
        CancellationToken cancellationToken)
    {
        var published = await wallService.PublishWallLayoutAsync(
            id,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(published);
    }

    [Authorize(Roles = WallManageRoles)]
    [HttpPost("layouts/{siteId:guid}/rollback")]
    [ProducesResponseType(typeof(WallRollbackResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<WallRollbackResultDto>> RollbackLayout(
        Guid siteId,
        CancellationToken cancellationToken)
    {
        var result = await wallService.RollbackWallLayoutAsync(
            siteId,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(result);
    }
}
