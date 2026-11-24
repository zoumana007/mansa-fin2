import { Controller, Get, Header, Req } from "@nestjs/common";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CardsService } from "./cards.service.js";

@Controller("v1/cards")
@RequireAuthenticated()
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get("runtime")
  @Header("Cache-Control", "private, no-store")
  getRuntime(@Req() request: AuthenticatedRequest) {
    return this.cards.getRuntime(request.authentication.userId);
  }
}
