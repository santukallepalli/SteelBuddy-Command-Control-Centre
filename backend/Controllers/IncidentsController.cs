using System.Security.Claims;
using BuddyCommand.Api.DTOs.Incidents;
using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/v1/incidents")]
public class IncidentsController(IIncidentsService incidentsService) : ControllerBase
{
    private const string ReadRoles =
        "PlatformAdmin,ShiftSupervisor,CctvEngineer,FleetEngineer,DashboardEngineer,IntegrationSupport,Auditor";

    private const string MutateRoles =
        "PlatformAdmin,ShiftSupervisor,CctvEngineer,FleetEngineer,DashboardEngineer,IntegrationSupport";

    [Authorize(Roles = ReadRoles)]
    [HttpGet("context")]
    [ProducesResponseType(typeof(IncidentFormContextDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentFormContextDto>> GetContext(CancellationToken cancellationToken)
    {
        var ctx = await incidentsService.GetFormContextAsync(GetRequiredUserId(), cancellationToken);
        return Ok(ctx);
    }

    [Authorize(Roles = ReadRoles)]
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<IncidentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<IncidentDto>>> GetIncidents(
        [FromQuery] Guid? siteId,
        [FromQuery] IncidentSeverity? severity,
        [FromQuery] IncidentStatus? status,
        [FromQuery] bool overdueOnly = false,
        CancellationToken cancellationToken = default)
    {
        var items = await incidentsService.GetIncidentsAsync(
            GetRequiredUserId(),
            siteId,
            severity,
            status,
            overdueOnly,
            cancellationToken);
        return Ok(items);
    }

    [Authorize(Roles = ReadRoles)]
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> GetIncident(
        Guid id,
        CancellationToken cancellationToken)
    {
        var detail = await incidentsService.GetIncidentDetailAsync(id, GetRequiredUserId(), cancellationToken);
        return Ok(detail);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<IncidentDetailDto>> CreateIncident(
        [FromBody] CreateIncidentRequest request,
        CancellationToken cancellationToken)
    {
        var created = await incidentsService.CreateIncidentAsync(request, GetRequiredUserId(), cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("{id:guid}/acknowledge")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> Acknowledge(
        Guid id,
        [FromBody] AcknowledgeIncidentRequest? request,
        CancellationToken cancellationToken)
    {
        var updated = await incidentsService.AcknowledgeIncidentAsync(
            id,
            request ?? new AcknowledgeIncidentRequest(),
            GetRequiredUserId(),
            cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("{id:guid}/notes")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> AddNote(
        Guid id,
        [FromBody] AddIncidentNoteRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await incidentsService.AddNoteAsync(id, request, GetRequiredUserId(), cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = "PlatformAdmin,ShiftSupervisor")]
    [HttpPost("{id:guid}/reassign")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> Reassign(
        Guid id,
        [FromBody] ReassignIncidentRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await incidentsService.ReassignIncidentAsync(id, request, GetRequiredUserId(), cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("{id:guid}/escalate")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> Escalate(
        Guid id,
        [FromBody] EscalateIncidentRequest? request,
        CancellationToken cancellationToken)
    {
        var updated = await incidentsService.EscalateIncidentAsync(
            id,
            request ?? new EscalateIncidentRequest(),
            GetRequiredUserId(),
            cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("{id:guid}/resolve")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> Resolve(
        Guid id,
        [FromBody] ResolveIncidentRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await incidentsService.ResolveIncidentAsync(id, request, GetRequiredUserId(), cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("{id:guid}/close")]
    [ProducesResponseType(typeof(IncidentDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<IncidentDetailDto>> Close(
        Guid id,
        [FromBody] CloseIncidentRequest? request,
        CancellationToken cancellationToken)
    {
        var isSupervisorOrAdmin = User.IsInRole("PlatformAdmin") || User.IsInRole("ShiftSupervisor");
        var updated = await incidentsService.CloseIncidentAsync(
            id,
            request ?? new CloseIncidentRequest(),
            GetRequiredUserId(),
            isSupervisorOrAdmin,
            cancellationToken);
        return Ok(updated);
    }

    [Authorize(Roles = MutateRoles)]
    [HttpPost("/api/v1/duties/{dutyId:guid}/handover/accept")]
    [ProducesResponseType(typeof(ShiftDutyDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ShiftDutyDto>> AcceptHandover(
        Guid dutyId,
        [FromBody] AcceptHandoverRequest? request,
        CancellationToken cancellationToken)
    {
        var isSupervisorOrAdmin = User.IsInRole("PlatformAdmin") || User.IsInRole("ShiftSupervisor");
        var updated = await incidentsService.AcceptHandoverAsync(
            dutyId,
            request ?? new AcceptHandoverRequest(),
            GetRequiredUserId(),
            isSupervisorOrAdmin,
            cancellationToken);
        return Ok(updated);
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
