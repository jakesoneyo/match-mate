import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { TeamsModule } from './teams/teams.module';
import { MatchesModule } from './matches/matches.module';
import { AttendanceModule } from './attendance/attendance.module';
import { RealtimeModule } from './realtime/realtime.module';
import { TeamSplitModule } from './team-split/team-split.module';
import { BracketModule } from './bracket/bracket.module';
import { MomModule } from './mom/mom.module';
import { RankingsModule } from './rankings/rankings.module';
import { FeedbackModule } from './feedback/feedback.module';
import { AppFeedbackModule } from './app-feedback/app-feedback.module';
import { ChatModule } from './chat/chat.module';
import { DuesModule } from './dues/dues.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ScheduleModule.forRoot(),
    PrismaModule,
    HealthModule,
    AuthModule,
    TeamsModule,
    MatchesModule,
    AttendanceModule,
    RealtimeModule,
    TeamSplitModule,
    BracketModule,
    MomModule,
    RankingsModule,
    FeedbackModule,
    AppFeedbackModule,
    ChatModule,
    DuesModule,
  ],
})
export class AppModule {}
