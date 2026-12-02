using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.Services;

public interface IShiftsService
{
    Task<IReadOnlyList<ShiftSummaryDto>> GetShiftsAsync(Guid userId, Guid? siteId, ShiftStatus? status, CancellationToken cancellationToken = default);
    Task<ShiftSummaryDto> CreateShiftAsync(CreateShiftRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<ShiftSummaryDto> UpdateShiftAsync(Guid shiftId, UpdateShiftRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<ShiftSummaryDto> CopyShiftAsync(Guid sourceShiftId, CopyShiftRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<ShiftDutyDto>> GetShiftDutiesAsync(Guid shiftId, Guid userId, CancellationToken cancellationToken = default);
    Task<ShiftDutyDto> AddDutyAsync(Guid shiftId, CreateShiftDutyRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<ShiftDutyDto> UpdateDutyAsync(Guid dutyId, UpdateShiftDutyRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<TransferDutyResponse> TransferDutyAsync(Guid dutyId, TransferDutyRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<EligibleEngineerDto>> GetEligibleEngineersAsync(Guid userId, Guid? siteId, CancellationToken cancellationToken = default);
    Task<MyShiftDto> GetMyShiftAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<MyShiftDto> PreviewShiftForUserAsync(Guid shiftId, Guid targetUserId, Guid actingUserId, CancellationToken cancellationToken = default);
}
