import { injectable } from 'inversify';
import pino from 'pino';
import { ICardDuplicationService } from '../../interfaces/cards/card-duplication.interface';

@injectable()
export class CardDuplicationService implements ICardDuplicationService {
  private processedEvents = new Map<string, { processedAt: Date; attempts: number }>();
  
  private logger = pino({
    name: CardDuplicationService.name,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'customer.documentNumber', 
        'customer.email',
        'data.customer.documentNumber',
        'cardNumber',
        'cvv'
      ],
      censor: '***'
    },
    transport: { 
      target: 'pino-pretty', 
      options: { colorize: true, ignore: 'pid,hostname' } 
    },
  });

  isProcessed(eventId: string): boolean {
    return this.processedEvents.has(eventId);
  }

  markProcessed(eventId: string, attempts: number): void {
    this.processedEvents.set(eventId, {
      processedAt: new Date(),
      attempts,
    });
    this.logger.info(`Event marked as processed: eventId=${eventId}`);
  }

  markFailed(eventId: string, attempts: number): void {
    this.processedEvents.set(eventId, {
      processedAt: new Date(),
      attempts,
    });
    this.logger.warn(`Event marked as failed (DLQ): eventId=${eventId}`);
  }
}