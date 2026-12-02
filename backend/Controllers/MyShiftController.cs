using System.Security.Claims;
using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/me")]
public class MyShiftController(IShiftsService shiftsService) : ControllerBase
{
    [HttpGet("shift")]
    [ProducesResponseType(typeof(MyShiftDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<MyShiftDto>> GetMyShift(CancellationToken cancellationToken)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(raw, out var userId))
        {
            throw new UnauthorizedAppException("Valid user identity claim is missing.");
        }

        var result = await shiftsService.GetMyShiftAsync(userId, cancellationToken);
        return Ok(result);
    }
}
