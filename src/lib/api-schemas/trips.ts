import { z } from "zod/v4";

import { LanguageCode } from "./assistant";

// The phone's trip screens. Every demo trip, time and price is made up and labelled so on screen.

const Simulated = {
  tripId: z.string().min(1).max(60),
  delayMinutes: z.number().int().min(0).max(600),
  cancelled: z.boolean(),
  changeMinutes: z.number().int().min(5).max(120),
  language: LanguageCode,
};

export const TripBoardOutput = z.object({
  trips: z.array(
    z.object({
      id: z.string(),
      from: z.string(),
      via: z.string(),
      to: z.string(),
      leaves: z.string(),
    }),
  ),
  // The trip kept in the traveller's account, if any.
  saved: z
    .object({
      tripId: z.string(),
      delayMinutes: z.number(),
      cancelled: z.boolean(),
      changeMinutes: z.number(),
    })
    .nullable(),
});

export const WatchTripInput = z.object({
  ...Simulated,
  // False when the phone is only showing the trip it just loaded from the account, so opening the screen writes nothing.
  save: z.boolean().optional(),
});

export const WatchTripOutput = z.object({
  tripId: z.string(),
  from: z.string(),
  via: z.string(),
  to: z.string(),
  colour: z.enum(["green", "amber", "red"]),
  // The spoken-alert wording, in English.
  summary: z.string(),
  leg1: z.object({
    name: z.string(),
    departs: z.string(),
    bookedArrival: z.string(),
    expectedArrival: z.string(),
    cancelled: z.boolean(),
    delayMinutes: z.number(),
  }),
  leg2: z.object({ name: z.string(), departs: z.string(), arrives: z.string() }),
  // Best first; empty while the change is safe.
  backups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      // train, bus or cab
      mode: z.string(),
      from: z.string(),
      to: z.string(),
      departs: z.string(),
      arrives: z.string(),
      priceRupees: z.number(),
      // Only for a replacement of the first leg: whether the booked onward leg is still caught.
      keepsConnection: z.boolean().nullable(),
    }),
  ),
  // Whether the trip was kept in the account, and whether this state is a new alert.
  saved: z.boolean(),
  newAlert: z.boolean(),
});

export const SpeakTripAlertInput = z.object(Simulated);

export const SpokenOutput = z.object({
  text: z.string(),
  // Base64 audio in audioMime's format; null when no voice could be made.
  audioBase64: z.string().nullable(),
  audioMime: z.string(),
});

export const CheckLiveTrainsInput = z.object({
  arrivingTrain: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,6}$/),
  departingTrain: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,6}$/),
  station: z.string().trim().min(2).max(40),
  changeMinutes: z.number().int().min(5).max(120),
  language: LanguageCode,
});

const LiveTrain = z.object({ title: z.string(), note: z.string() }).nullable();

export const CheckLiveTrainsOutput = z.object({
  // False when the check could not be made; `problem` then says why in plain words.
  ok: z.boolean(),
  problem: z.string().nullable(),
  colour: z.enum(["green", "amber", "red"]).nullable(),
  // One sentence with the verdict, in English.
  summary: z.string().nullable(),
  arriving: LiveTrain,
  departing: LiveTrain,
  arrivalLine: z.string().nullable(),
  departureLine: z.string().nullable(),
  // The result as it is read aloud, in the chosen language.
  spokenText: z.string().nullable(),
  audioBase64: z.string().nullable(),
  audioMime: z.string(),
});
