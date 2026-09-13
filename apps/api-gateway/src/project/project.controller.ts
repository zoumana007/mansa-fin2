import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ProjectService } from "./project.service.js";
import { calculateProjectPlan } from "./project-calculator.js";

class CreateProjectDto {
  @IsString() @Length(1, 150) title!: string;
  @IsString() @Length(1, 80) category!: string;
  @Matches(/^\d+$/) targetAmount!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsOptional() @IsISO8601() targetDate?: string;
}
class TransitionProjectDto { @Matches(/^(ACTIVE|PAUSED|COMPLETED|CANCELLED|ARCHIVED)$/) status!: "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED"; }
class ProjectCalculatorDto {
  @Matches(/^\d+$/) targetAmount!: string;
  @Matches(/^\d+$/) currentAmount!: string;
  @Matches(/^\d+$/) months!: string;
}

@Controller("v1/projects")
@RequireAuthenticated()
export class ProjectController {
  constructor(private readonly projects: ProjectService) {}
  @Get() list(@Req() request: AuthenticatedRequest) { return this.projects.list(request.authentication.userId); }
  @Post() create(@Body() input: CreateProjectDto, @Req() request: AuthenticatedRequest) { return this.projects.create(request.authentication.userId, input); }
  @Post(":projectId/status") transition(@Param("projectId", new ParseUUIDPipe()) projectId: string, @Body() input: TransitionProjectDto, @Req() request: AuthenticatedRequest) { return this.projects.transition(request.authentication.userId, projectId, input.status); }
  @Post("calculator") calculate(@Body() input: ProjectCalculatorDto) { return calculateProjectPlan(BigInt(input.targetAmount), BigInt(input.currentAmount), Number(input.months)); }
}
