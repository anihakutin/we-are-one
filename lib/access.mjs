import { z } from "zod";
export function verifiedEmail(user) {
  const email = user?.primaryEmailAddress;
  if (email?.verification?.status !== "verified") return null;
  const parsed = z.email().safeParse(email.emailAddress);
  // Clerk development addresses with this suffix use a fixed test code.
  if (!parsed.success || /\+clerk_test@/i.test(parsed.data)) return null;
  return parsed.data.toLowerCase();
}

const assignment = z
  .object({
    email: z.email().max(254).toLowerCase(),
    role: z.enum(["admin", "reviewer", "remove"]),
  })
  .strict();
export class AccessDenied extends Error {}

// An assignment can precede registration. Bind it to the verified account
// on first use, so another account cannot inherit a recycled address.
export async function permissions(db, id, email, owner) {
  if (!email || !id) throw new AccessDenied("Verify your primary email first.");
  if (email === owner) return { admin: true, reviewer: true, owner: true };
  const {
    rows: [staff],
  } = await db.query(
    "SELECT role,user_id FROM staff WHERE email=$1 FOR UPDATE",
    [email],
  );
  if (staff && !staff.user_id) {
    await db.query("UPDATE staff SET user_id=$1 WHERE email=$2", [id, email]);
  }
  const role =
    staff && (!staff.user_id || staff.user_id === id) ? staff.role : null;
  return { admin: role === "admin", reviewer: !!role, owner: false };
}

export async function manage(db, actor, owner, action, data) {
  const access = await permissions(db, actor.id, actor.email, owner);
  if (!access.admin) throw new AccessDenied("Administrator access required.");
  if (action === "assign") {
    const { email, role } = assignment.parse(data);
    if (email === owner || email === actor.email)
      throw new AccessDenied("You cannot change the owner or your own role.");
    if (role === "remove") {
      await db.query("DELETE FROM staff WHERE email=$1", [email]);
    } else {
      await db.query(
        `INSERT INTO staff(email,role,assigned_by) VALUES($1,$2,$3)
      ON CONFLICT(email) DO UPDATE SET role=EXCLUDED.role,assigned_by=EXCLUDED.assigned_by,assigned_at=now()`,
        [email, role, actor.id],
      );
    }
    await db.query(
      "INSERT INTO staff_events(actor,email,action) VALUES($1,$2,$3)",
      [actor.id, email, role],
    );
  }
  return (
    await db.query(
      "SELECT email,role,user_id IS NOT NULL AS active FROM staff ORDER BY email",
    )
  ).rows;
}
