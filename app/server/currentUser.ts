import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
import prisma from "@/app/server/prisma";

// Returns the logged-in user (from the authToken cookie), or null.
export async function getCurrentUser() {
  const token = cookies().get("authToken")?.value;
  if (!token) return null;
  try {
    jwt.verify(token, process.env.SECURITY_KEY as string);
    const [tokenRow] = await prisma.token.findMany({ where: { token } });
    if (!tokenRow) return null;
    return await prisma.registration.findUnique({
      where: { id: tokenRow.userId },
    });
  } catch {
    return null;
  }
}
