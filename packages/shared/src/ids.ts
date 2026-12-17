import { z } from "zod";

/** All entities use UUIDs so that records can be created offline without a server round trip. */
export const Id = z.uuid();
export type Id = z.infer<typeof Id>;

export const Timestamp = z.iso.datetime();
export type Timestamp = z.infer<typeof Timestamp>;
