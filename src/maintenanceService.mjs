export class MaintenanceService {
    constructor(
        sessionRepository,
        rateLimitRepository,
        { now = Date.now } = {}
    ) {
        this.sessionRepository = sessionRepository;
        this.rateLimitRepository = rateLimitRepository;
        this.now = now;
    }

    async run() {
        const now = this.now();

        const expiredSessions =
            await this.sessionRepository.deleteExpired(now);

        const expiredRateLimits =
            await this.rateLimitRepository.deleteExpired(now);

        return {
            expiredSessions,
            expiredRateLimits
        };
    }
}