import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import { IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ProjectService } from "./project.service.js";

class CreateProjectDto {
  @IsString() @Length(1, 150) title!: string;
  @IsString() @Length(1, 80) category!: string;
  @Matches(/^\d+$/) targetAmount!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsOptional() @IsISO8601() targetDate?: string;
}

@Controller("v1/projects")
@RequireAuthenticated()
export class ProjectController {
  constructor(private readonly projects: ProjectService) {}
  @Get() list(@Req() request: AuthenticatedRequest) { return this.projects.list(request.authentication.userId); }
  @Post() create(@Body() input: CreateProjectDto, @Req() request: AuthenticatedRequest) { return this.projects.create(request.authentication.userId, input); }
}
