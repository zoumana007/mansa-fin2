import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";

import { CardsService } from "./cards.service.js";

@Controller("v1/cards")
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get("runtime")
  getRuntime(@Req() request: Request & { user?: { sub?: string } }) {
    const userId = request.user?.sub ?? "";
    return this.cards.getRuntime(userId);
  }
}
