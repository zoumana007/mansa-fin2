import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import {
  IsBoolean,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";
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
  @IsOptional() @IsInt() @Min(1) @Max(5) priority?: number;
  @IsOptional() @IsString() @Length(1, 2_000) notes?: string;
}
class TransitionProjectDto {
  @Matches(/^(ACTIVE|PAUSED|COMPLETED|CANCELLED|ARCHIVED)$/) status!:
    "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED";
}
class ProjectCalculatorDto {
  @Matches(/^\d+$/) targetAmount!: string;
  @Matches(/^\d+$/) currentAmount!: string;
  @IsISO8601() targetDate!: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
}
class PurchasePlannerDto {
  @Matches(/^\d+$/) targetAmount!: string;
  @IsISO8601() targetDate!: string;
  @IsString() walletId!: string;
}
class CreateProjectReminderDto {
  @IsString() @Length(1, 160) title!: string;
  @IsISO8601() scheduledAt!: string;
}
class CreateProjectDeadlineDto {
  @IsString() @Length(1, 160) title!: string;
  @Matches(/^\d+$/) plannedAmount!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @IsISO8601() scheduledAt!: string;
  @IsOptional() @IsISO8601() reminderAt?: string;
}
class UpdateProjectDeadlineDto {
  @Matches(/^(COMPLETED|CANCELLED)$/) status!: "COMPLETED" | "CANCELLED";
}
class CreateProjectChecklistItemDto {
  @IsString() @Length(1, 240) title!: string;
}
class UpdateProjectChecklistItemDto {
  @IsBoolean() completed!: boolean;
}

@Controller("v1/projects")
@RequireAuthenticated()
export class ProjectController {
  constructor(private readonly projects: ProjectService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.projects.list(request.authentication.userId);
  }
  @Post() create(@Body() input: CreateProjectDto, @Req() request: AuthenticatedRequest) {
    return this.projects.create(request.authentication.userId, input);
  }
  @Post("calculator") calculate(
    @Body() input: ProjectCalculatorDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.calculate(request.authentication.userId, input);
  }
  @Post("purchase-planner") purchasePlan(
    @Body() input: PurchasePlannerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.purchasePlan(request.authentication.userId, input);
  }
  @Get(":projectId/history") history(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.history(request.authentication.userId, projectId);
  }
  @Get(":projectId/reminders") reminders(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.listReminders(request.authentication.userId, projectId);
  }
  @Post(":projectId/reminders") createReminder(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Body() input: CreateProjectReminderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.createReminder(request.authentication.userId, projectId, input);
  }
  @Post(":projectId/reminders/:reminderId/dismiss") dismissReminder(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reminderId", new ParseUUIDPipe()) reminderId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.dismissReminder(request.authentication.userId, projectId, reminderId);
  }
  @Get(":projectId/deadlines") deadlines(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.deadlines(request.authentication.userId, projectId);
  }
  @Post(":projectId/deadlines") createDeadline(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Body() input: CreateProjectDeadlineDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.createDeadline(request.authentication.userId, projectId, input);
  }
  @Post(":projectId/deadlines/:deadlineId/status") updateDeadline(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("deadlineId", new ParseUUIDPipe()) deadlineId: string,
    @Body() input: UpdateProjectDeadlineDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.setDeadlineStatus(
      request.authentication.userId,
      projectId,
      deadlineId,
      input.status,
    );
  }
  @Get(":projectId/checklist") checklist(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.checklist(request.authentication.userId, projectId);
  }
  @Post(":projectId/checklist") createChecklistItem(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Body() input: CreateProjectChecklistItemDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.createChecklistItem(request.authentication.userId, projectId, input.title);
  }
  @Post(":projectId/checklist/:itemId") updateChecklistItem(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body() input: UpdateProjectChecklistItemDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.setChecklistItemCompleted(
      request.authentication.userId,
      projectId,
      itemId,
      input.completed,
    );
  }
  @Post(":projectId/status") transition(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Body() input: TransitionProjectDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projects.transition(request.authentication.userId, projectId, input.status);
  }
}
