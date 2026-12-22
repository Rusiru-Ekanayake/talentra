import { Router } from "express";
import { cvUpload } from "../middleware/cvUpload.js";
import { validateBody } from "../middleware/validate.js";
import { publicRateLimit } from "../middleware/publicRateLimit.js";
import { guestApplySchema, trackingSchema, submitGuestApplication, trackGuestApplication } from "../controllers/guestApplicationController.js";
export const guestApplicationRoutes=Router();
guestApplicationRoutes.post("/",publicRateLimit({limit:20,windowMs:600000}),cvUpload,validateBody(guestApplySchema),submitGuestApplication);
guestApplicationRoutes.post("/track",publicRateLimit({limit:60,windowMs:60000}),validateBody(trackingSchema),trackGuestApplication);
