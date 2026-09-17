import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { TransactionNoteController } from "./transaction-note.controller.js";
import { TransactionNoteService } from "./transaction-note.service.js";
@Module({
  controllers: [TransactionNoteController],
  providers: [TransactionNoteService, PrismaService],
})
export class TransactionNoteModule {}
