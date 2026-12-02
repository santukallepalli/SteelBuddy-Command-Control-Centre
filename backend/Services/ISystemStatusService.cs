using BuddyCommand.Api.DTOs;

namespace BuddyCommand.Api.Services;

public interface ISystemStatusService
{
    Task<SystemStatusDto> GetSystemStatusAsync(CancellationToken cancellationToken = default);
}
