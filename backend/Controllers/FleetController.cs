using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1/fleet")]
public class FleetController(IOperationsService operationsService) : ControllerBase
{
    private const string ReadRoles =
        "PlatformAdmin,ShiftSupervisor,FleetEngineer,IntegrationSupport,Auditor";

    private const string EditTripRoles =
        "PlatformAdmin,ShiftSupervisor,FleetEngineer";

    private const string GpsFixRoles =
        "PlatformAdmin,ShiftSupervisor,FleetEngineer,IntegrationSupport";

    [Authorize(Roles = ReadRoles)]
    [HttpGet("trips")]
    [ProducesResponseType(typeof(FleetTripsResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<FleetTripsResponseDto>> GetTrips(
        [FromQuery] Guid? siteId,
        [FromQuery] LoadStatus? loadStatus,
        [FromQuery] bool staleOnly = false,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var result = await operationsService.GetFleetTripsAsync(
            UserAccessHelper.GetRequiredUserId(User),
            siteId,
            loadStatus,
            staleOnly,
            search,
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = EditTripRoles)]
    [HttpPost("trips")]
    [ProducesResponseType(typeof(FleetTripDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<FleetTripDto>> CreateTrip(
        [FromBody] CreateFleetTripRequest request,
        CancellationToken cancellationToken)
    {
        var created = await operationsService.CreateFleetTripAsync(
            request,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Roles = EditTripRoles)]
    [HttpPatch("trips/{id:guid}")]
    [ProducesResponseType(typeof(FleetTripDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<FleetTripDto>> UpdateTrip(
        Guid id,
        [FromBody] UpdateFleetTripRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await operationsService.UpdateFleetTripAsync(
            id,
            request,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = GpsFixRoles)]
    [HttpPost("trips/{id:guid}/gps-fix")]
    [ProducesResponseType(typeof(GpsFixResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<GpsFixResultDto>> RecordGpsFix(
        Guid id,
        [FromBody] RecordGpsFixRequest request,
        CancellationToken cancellationToken)
    {
        var result = await operationsService.RecordGpsFixAsync(
            id,
            request,
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = ReadRoles)]
    [HttpGet("live")]
    [ProducesResponseType(typeof(LiveFleetResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LiveFleetResponseDto>> GetLiveFleet(
        [FromQuery] string? status = null,
        [FromQuery] bool staleOnly = false,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var result = await operationsService.GetLiveFleetAsync(
            UserAccessHelper.GetRequiredUserId(User),
            status,
            staleOnly,
            search,
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = GpsFixRoles)]
    [HttpPost("live/refresh")]
    [ProducesResponseType(typeof(LiveFleetResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LiveFleetResponseDto>> RefreshLiveFleet(
        CancellationToken cancellationToken = default)
    {
        var result = await operationsService.RefreshLiveFleetAsync(
            UserAccessHelper.GetRequiredUserId(User),
            cancellationToken);
        return Ok(result);
    }
}
