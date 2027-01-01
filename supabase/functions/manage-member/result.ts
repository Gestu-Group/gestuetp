export interface Result { status: number; body: Record<string, unknown> }

export const refuse = (status: number, error: string): Result => ({ status, body: { error } })
