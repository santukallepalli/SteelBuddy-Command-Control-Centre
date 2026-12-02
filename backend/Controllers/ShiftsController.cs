using System.Security.Claims;
using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin,ShiftSupervisor")]
[Route("api/v1/shifts")]
public class ShiftsController(IShiftsService shiftsService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<ShiftSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ShiftSummaryDto>>> GetShifts(
        [FromQuery] Guid? siteId,
        [FromQuery] ShiftStatus? status,
        CancellationToken cancellationToken)
    {
        var shifts = await shiftsService.GetShiftsAsync(GetRequiredUserId(), siteId, status, cancellationToken);
        return Ok(shifts);
    }

    [HttpPost]
    [ProducesResponseType(typeof(ShiftSummaryDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<ShiftSummaryDto>> CreateShift(
        [FromBody] CreateShiftRequest request,
        CancellationToken cancellationToken)
    {
        var created = await shiftsService.CreateShiftAsync(request, GetRequiredUserId(), cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPatch("{id:guid}")]
    [ProducesResponseType(typeof(ShiftSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ShiftSummaryDto>> UpdateShift(
        Guid id,
        [FromBody] UpdateShiftRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await shiftsService.UpdateShiftAsync(id, request, GetRequiredUserId(), cancellationToken);
        return Ok(updated);
    }

    [HttpPost("{id:guid}/copy")]
    [ProducesResponseType(typeof(ShiftSummaryDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<ShiftSummaryDto>> CopyShift(
        Guid id,
        [FromBody] CopyShiftRequest request,
        CancellationToken cancellationToken)
    {
        var copied = await shiftsService.CopyShiftAsync(id, request, GetRequiredUserId(), cancellationToken);
        return StatusCode(StatusCodes.Status201Created, copied);
    }

    [HttpGet("{id:guid}/duties")]
    [ProducesResponseType(typeof(IReadOnlyList<ShiftDutyDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ShiftDutyDto>>> GetShiftDuties(
        Guid id,
        CancellationToken cancellationToken)
    {
        var duties = await shiftsService.GetShiftDutiesAsync(id, GetRequiredUserId(), cancellationToken);
        return Ok(duties);
    }

    [HttpPost("{id:guid}/duties")]
    [ProducesResponseType(typeof(ShiftDutyDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<ShiftDutyDto>> AddDuty(
        Guid id,
        [FromBody] CreateShiftDutyRequest request,
        CancellationToken cancellationToken)
    {
        var created = await shiftsService.AddDutyAsync(id, request, GetRequiredUserId(), cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPatch("/api/v1/duties/{dutyId:guid}")]
    [ProducesResponseType(typeof(ShiftDutyDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ShiftDutyDto>> UpdateDuty(
        Guid dutyId,
        [FromBody] UpdateShiftDutyRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await shiftsService.UpdateDutyAsync(dutyId, request, GetRequiredUserId(), cancellationToken);
        return Ok(updated);
    }

    [HttpPost("/api/v1/duties/{dutyId:guid}/transfer")]
    [ProducesResponseType(typeof(TransferDutyResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<TransferDutyResponse>> TransferDuty(
        Guid dutyId,
        [FromBody] TransferDutyRequest request,
        CancellationToken cancellationToken)
    {
        var result = await shiftsService.TransferDutyAsync(dutyId, request, GetRequiredUserId(), cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:guid}/preview/{userId:guid}")]
    [ProducesResponseType(typeof(MyShiftDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<MyShiftDto>> PreviewShift(
        Guid id,
        Guid userId,
        CancellationToken cancellationToken)
    {
        var preview = await shiftsService.PreviewShiftForUserAsync(id, userId, GetRequiredUserId(), cancellationToken);
        return Ok(preview);
    }

    [HttpGet("eligible-engineers")]
    [ProducesResponseType(typeof(IReadOnlyList<EligibleEngineerDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<EligibleEngineerDto>>> GetEligibleEngineers(
        [FromQuery] Guid? siteId,
        CancellationToken cancellationToken)
    {
        var engineers = await shiftsService.GetEligibleEngineersAsync(GetRequiredUserId(), siteId, cancellationToken);
        return Ok(engineers);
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
