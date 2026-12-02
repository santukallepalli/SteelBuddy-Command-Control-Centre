namespace BuddyCommand.Api.Models;

public class User
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<UserRole> UserRoles { get; set; } = [];
    public ICollection<RefreshToken> RefreshTokens { get; set; } = [];
    public ICollection<ShiftDuty> PrimaryShiftDuties { get; set; } = [];
    public ICollection<ShiftDuty> BackupShiftDuties { get; set; } = [];
    public ICollection<Incident> AssignedIncidents { get; set; } = [];
    public ICollection<IncidentEvent> IncidentEvents { get; set; } = [];
    public ICollection<WallLayout> UpdatedWallLayouts { get; set; } = [];
    public ICollection<AuditLog> AuditLogs { get; set; } = [];
}
