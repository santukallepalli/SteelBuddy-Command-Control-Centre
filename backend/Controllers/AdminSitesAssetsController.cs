using System.Security.Claims;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1")]
public class AdminSitesAssetsController(ISitesAssetsService sitesAssetsService) : ControllerBase
{
    [Authorize(Roles = "PlatformAdmin,ShiftSupervisor")]
    [HttpGet("sites")]
    [ProducesResponseType(typeof(IReadOnlyList<SiteDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SiteDto>>> GetSites(
        [FromQuery] string? search,
        [FromQuery] SiteType? siteType,
        [FromQuery] bool? isActive,
        CancellationToken cancellationToken)
    {
        var sites = await sitesAssetsService.GetSitesAsync(
            GetRequiredUserId(),
            search,
            siteType,
            isActive,
            cancellationToken);
        return Ok(sites);
    }

    [Authorize(Roles = "PlatformAdmin")]
    [HttpPost("sites")]
    [ProducesResponseType(typeof(SiteDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<SiteDto>> CreateSite(
        [FromBody] CreateSiteRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var created = await sitesAssetsService.CreateSiteAsync(request, actingUserId, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Roles = "PlatformAdmin")]
    [HttpPatch("sites/{id:guid}")]
    [ProducesResponseType(typeof(SiteDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SiteDto>> UpdateSite(
        Guid id,
        [FromBody] UpdateSiteRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var updated = await sitesAssetsService.UpdateSiteAsync(id, request, actingUserId, cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = "PlatformAdmin,ShiftSupervisor")]
    [HttpGet("assets")]
    [ProducesResponseType(typeof(IReadOnlyList<AssetDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AssetDto>>> GetAssets(
        [FromQuery] Guid? siteId,
        [FromQuery] AssetType? assetType,
        [FromQuery] AssetStatus? status,
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var assets = await sitesAssetsService.GetAssetsAsync(
            GetRequiredUserId(),
            siteId,
            assetType,
            status,
            search,
            cancellationToken);
        return Ok(assets);
    }

    [Authorize(Roles = "PlatformAdmin")]
    [HttpPost("assets")]
    [ProducesResponseType(typeof(AssetDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<AssetDto>> CreateAsset(
        [FromBody] CreateAssetRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var created = await sitesAssetsService.CreateAssetAsync(request, actingUserId, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Roles = "PlatformAdmin")]
    [HttpPatch("assets/{id:guid}")]
    [ProducesResponseType(typeof(AssetDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AssetDto>> UpdateAsset(
        Guid id,
        [FromBody] UpdateAssetRequest request,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        var updated = await sitesAssetsService.UpdateAssetAsync(id, request, actingUserId, cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = "PlatformAdmin")]
    [HttpDelete("assets/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAsset(
        Guid id,
        CancellationToken cancellationToken)
    {
        var actingUserId = GetRequiredUserId();
        await sitesAssetsService.DeleteAssetAsync(id, actingUserId, cancellationToken);
        return NoContent();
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
