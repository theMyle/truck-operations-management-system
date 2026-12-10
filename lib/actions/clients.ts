"use server";

import { insertClientSchema } from "@/lib/db/schema";
import { clientRepository } from "@/lib/repositories/client.repository";
import { actionClient } from "@/lib/safe-action";
import { revalidatePath, unstable_cache, updateTag, revalidateTag } from "next/cache";
import { z } from "zod";

function safeUpdateTag(tag: string) {
  try {
    updateTag(tag);
  } catch {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Ignore if outside Next.js request context
    }
  }
}

const routeRateSchema = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    if (val === null || val === undefined) return undefined;
    const cleaned = val.trim().replace(/,/g, "");
    return cleaned === "" ? undefined : cleaned;
  })
  .refine(
    (val) => val === undefined || /^\d+(\.\d{1,2})?$/.test(val),
    "Invalid rate format. Please enter a valid number (e.g. 2997.13).",
  );

function toSafeClientError(err: unknown, fallback: string): Error {
  if (err instanceof Error) {
    // Pass through intentional domain validation messages; hide raw Drizzle SQL/params dumps
    if (!err.message.startsWith("Failed query:")) {
      return err;
    }
    console.error("Client DB error:", err);
  }
  return new Error(fallback);
}

const clientInputSchema = insertClientSchema
  .omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  })
  .extend({
    soaConfig: z
      .object({
        orientation: z.enum(["portrait", "landscape"]).optional(),
        columns: z.array(z.string()).optional(),
        includeVatDefault: z.boolean().optional(),
        includeEwtDefault: z.boolean().optional(),
        customNotes: z.string().optional(),
      })
      .optional(),
    routes: z
      .array(
        z.object({
          route: z.string().trim().min(1, "Route cannot be empty"),
          rate: routeRateSchema,
        }),
      )
      .default([]),
  });

const getCachedClients = unstable_cache(
  async () => clientRepository.getAll(),
  ["clients-master"],
  { tags: ["clients"], revalidate: 3600 }
);

export const getClientAction = actionClient.action(async () => {
  return await getCachedClients();
});

export const getAllClientsAction = getClientAction;

export const createClientAction = actionClient
  .inputSchema(clientInputSchema)
  .action(async ({ parsedInput }) => {
    const { routes, ...clientData } = parsedInput;

    const existingClient = await clientRepository.getByName(
      clientData.clientName,
    );
    if (existingClient) {
      throw new Error(
        `A client with the name "${clientData.clientName}" already exists.`,
      );
    }

    try {
      const newClient = await clientRepository.add(clientData, routes ?? []);
      safeUpdateTag("clients");
      revalidatePath("/registration");
      return { success: true, data: newClient };
    } catch (err) {
      throw toSafeClientError(
        err,
        "Failed to save client routes. Please check all route names and rates.",
      );
    }
  });

export const updateClientAction = actionClient
  .inputSchema(
    clientInputSchema
      .partial()
      .extend({ id: z.string().uuid("Client id is required for updates") }),
  )
  .action(async ({ parsedInput }) => {
    const { id, routes, ...updateData } = parsedInput;
    try {
      const updated = await clientRepository.update(id, updateData, routes);
      safeUpdateTag("clients");
      revalidatePath("/registration");
      return updated;
    } catch (err) {
      throw toSafeClientError(
        err,
        "Failed to update client routes. Please check all route names and rates.",
      );
    }
  });

import { verifyUserPassword } from "@/lib/auth/verify-password";

export const deleteClientAction = actionClient
  .inputSchema(
    z.object({
      id: z.string().uuid("Client id is required for deletion"),
      password: z.string().min(1, "Password is required"),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    const { id, password } = parsedInput;
    const passwordValid = await verifyUserPassword(ctx.userId, password);
    if (!passwordValid) {
      throw new Error("Incorrect password.");
    }
    const deleted = await clientRepository.delete(id);
    safeUpdateTag("clients");
    revalidatePath("/registration");
    return deleted;
  });

// getAllClientsAction is aliased to getClientAction above
