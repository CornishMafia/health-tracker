import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { z } from "zod";
import { db, pool } from "../db/index.js";
import { appUser } from "../db/schema.js";
import { hashPassword } from "../auth/password.js";

const NewUser = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Not a valid email address")),
  displayName: z.string().trim().min(1, "Display name is required").max(50),
  password: z.string().min(12, "Password must be at least 12 characters").max(256),
});

const rl = createInterface({ input: stdin, output: stdout });
const input = {
  email: await rl.question("Email: "),
  displayName: await rl.question("Display name: "),
  password: await rl.question("Password (12+ characters, visible as you type): "),
};
rl.close();

const result = NewUser.safeParse(input);
if (!result.success) {
  console.error(z.prettifyError(result.error));
  await pool.end();
  process.exit(1);
}
const { email, displayName, password } = result.data;

const [user] = await db
  .insert(appUser)
  .values({ email, displayName, passwordHash: await hashPassword(password) })
  .returning({ id: appUser.id, email: appUser.email });

if (!user) throw new Error("Failed to create user.");
console.log(`User created successfully: ${user.email} (ID: ${user.id})`);
await pool.end();