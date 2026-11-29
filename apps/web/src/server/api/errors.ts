import { fieldErrors } from "@aissistance/core";
import { ZodError } from "zod";
import { NotFoundError } from "../repo/actor";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return Response.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status, headers: err.headers },
    );
  }
  if (err instanceof ZodError) {
    return Response.json(
      {
        error: {
          code: "validation_error",
          message: "The request body is not valid.",
          details: fieldErrors(err),
        },
      },
      { status: 422 },
    );
  }
  if (err instanceof NotFoundError) {
    return Response.json({ error: { code: "not_found", message: err.message } }, { status: 404 });
  }
  console.error("[api] unexpected error", err);
  return Response.json(
    { error: { code: "internal_error", message: "Something went wrong." } },
    { status: 500 },
  );
}
