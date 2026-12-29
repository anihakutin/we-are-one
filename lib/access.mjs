// Email grants access only after Clerk verifies the primary address.
// Votes always use Clerk's immutable user ID, never an editable address.
export function verifiedMember(user, list) {
  const email = user?.primaryEmailAddress;
  if (email?.verification?.status !== "verified" || !email.emailAddress)
    return false;
  return (list || "")
    .split(",")
    .some(
      (item) => item.trim().toLowerCase() === email.emailAddress.toLowerCase(),
    );
}
