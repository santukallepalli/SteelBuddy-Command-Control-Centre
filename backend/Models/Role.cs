namespace BuddyCommand.Api.Models;

public class Role
{
    public Guid Id { get; set; }
    public RoleName Name { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = [];
}
