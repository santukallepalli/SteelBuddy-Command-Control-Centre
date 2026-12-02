using System.Security.Claims;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin")]
[Route("api/v1/admin")]
public class AdminUsersController(IAdminUsersService adminUsersService) : ControllerBase
{
    [HttpGet("users")]
    [ProducesResponseType(typeof(IReadOnlyList<AdminUserDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AdminUserDto>>> GetUsers(
        [FromQuery] string? search,
        [FromQuery] bool? isActive,
        CancellationToken cancellationToken)
    {
        var users = await adminUsersService.GetUsersAsync(search, isActive, cancellationToken);
        return Ok(users);
    }

    [HttpPost("users")]
    [ProducesResponseType(typeof(AdminUserDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<AdminUserDto>> CreateUser(
        [FromBody] CreateUserRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var created = await adminUsersService.CreateUserAsync(request, actingUserId, cancellationToken);
        return CreatedAtAction(nameof(GetUsers), new { id = created.Id }, created);
    }

    [HttpPatch("users/{id:guid}")]
    [ProducesResponseType(typeof(AdminUserDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminUserDto>> UpdateUser(
        Guid id,
        [FromBody] UpdateUserRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var updated = await adminUsersService.UpdateUserAsync(id, request, actingUserId, cancellationToken);
        return Ok(updated);
    }

    [HttpGet("roles")]
    [ProducesResponseType(typeof(IReadOnlyList<RoleDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RoleDto>>> GetRoles(CancellationToken cancellationToken)
    {
        var roles = await adminUsersService.GetRolesAsync(cancellationToken);
        return Ok(roles);
    }

    [HttpPost("users/{id:guid}/roles")]
    [ProducesResponseType(typeof(UserRoleGrantDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<UserRoleGrantDto>> GrantRole(
        Guid id,
        [FromBody] GrantUserRoleRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var grant = await adminUsersService.GrantRoleAsync(id, request, actingUserId, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, grant);
    }

    [HttpDelete("users/{id:guid}/roles/{userRoleId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RevokeRole(
        Guid id,
        Guid userRoleId,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        await adminUsersService.RevokeRoleAsync(id, userRoleId, actingUserId, cancellationToken);
        return NoContent();
    }

    [HttpGet("users/{id:guid}/effective-access")]
    [ProducesResponseType(typeof(EffectiveAccessPreviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EffectiveAccessPreviewDto>> GetEffectiveAccess(
        Guid id,
        CancellationToken cancellationToken)
    {
        var preview = await adminUsersService.GetEffectiveAccessAsync(id, cancellationToken);
        return Ok(preview);
    }

    [HttpPost("users/{id:guid}/sessions/revoke")]
    [ProducesResponseType(typeof(SessionRevokeResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<SessionRevokeResponse>> RevokeSessions(
        Guid id,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var result = await adminUsersService.RevokeUserSessionsAsync(id, actingUserId, cancellationToken);
        return Ok(result);
    }

    private Guid GetRequiredUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(raw, out var userId))
        {
            throw new UnauthorizedAppException("Valid user identity claim is missing.");
        }
        return userId;
    }
}
