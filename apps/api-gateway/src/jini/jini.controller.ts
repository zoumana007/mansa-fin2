import { Body, Controller, Post, Req } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { JINI_CLIENT_ROUTES, type JiniClientRoute } from "./jini-context.js";
import { JiniService } from "./jini.service.js";

class ResolveJiniContextDto {
  @IsIn(JINI_CLIENT_ROUTES) route!: JiniClientRoute;
  @Matches(/^[a-z]{2,3}(?:-[A-Z]{2})?$/) language!: string;
  @IsString() @Length(1, 50) appVersion!: string;
  @IsOptional() @Matches(/^[a-z0-9._-]{1,80}$/) productKey?: string;
}

@ApiTags("jini")
@Controller("v1/jini")
@RequireAuthenticated()
export class JiniController {
  constructor(private readonly jini: JiniService) {}

  @Post("context")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse()
  resolveContext(@Body() input: ResolveJiniContextDto, @Req() request: AuthenticatedRequest) {
    return this.jini.resolveClientContext(request.authentication.userId, input);
  }
}
