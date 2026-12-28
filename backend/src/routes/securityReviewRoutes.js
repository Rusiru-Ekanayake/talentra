import {Router} from "express";
import {requireAuth,requireRole} from "../middleware/auth.js";
import {validateBody} from "../middleware/validate.js";
import {listSecurityFlags,reviewSecurityFlag,securityReviewSchema} from "../controllers/securityReviewController.js";

export const securityReviewRoutes=Router();
securityReviewRoutes.use(requireAuth,requireRole("hr"));
securityReviewRoutes.get("/",listSecurityFlags);
securityReviewRoutes.patch("/:id",validateBody(securityReviewSchema),reviewSecurityFlag);
