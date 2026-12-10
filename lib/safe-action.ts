import { createSafeActionClient } from "next-safe-action";
import { UserRole } from "@/types/user";

export async function getServerUserRole(): Promise<{ userId: string | null; role: string }> {
    if (process.env.IS_TESTING === "true") {
        return { userId: "test_user_id", role: UserRole.ADMIN };
    }

    const { auth, currentUser } = await import("@clerk/nextjs/server");
    const { userId, sessionClaims } = await auth();

    if (!userId) {
        return { userId: null, role: "" };
    }

    let role = (sessionClaims?.metadata?.role as string) || "";
    if (!role) {
        const user = await currentUser();
        role = (user?.publicMetadata?.role as string) || "";
    }

    return { userId, role };
}

export const actionClient = createSafeActionClient({
    handleServerError(e) {
        return e.message;
    }
}).use(async ({ next }) => {
    const { userId, role } = await getServerUserRole();

    if (!userId) {
        throw new Error("Unauthorized");
    }

    return next({
        ctx: {
            userId,
            role,
        }
    });
});

export function hasPermission(userRole: string, allowedRoles: string[]) {
    return allowedRoles.includes(userRole);
}

export const adminActionClient = actionClient.use(async ({ next, ctx }) => {
    if (!hasPermission(ctx.role, [UserRole.ADMIN])) {
        throw new Error("Forbidden: Admin access required");
    }
    return next({ ctx });
});