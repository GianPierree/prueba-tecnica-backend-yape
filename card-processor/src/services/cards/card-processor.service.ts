import { inject, injectable } from 'inversify';
import pino from 'pino';

import { ICardIssuePayload } from '../../interfaces/cards/card-issue-payload.interface';
import { ICardProcessorService } from '../../interfaces/cards/card-processor.interface';
import { TYPES } from '../../types';
import { ICardEmission } from '../../interfaces/cards/card-emission.interface';
import { IKafkaEventBroker } from '../../interfaces/kafka/kafka-event-broker.interface';
import { IKafkaCloudEvent } from '../../interfaces/kafka/kafka-cloud-event.interface';
import { KAFKA_TOPICS } from '../../shared/constants';
import { ICardRetriesService } from '../../interfaces/cards/card-retries.interface';
import { EventCounterUtil } from '../../utils/event-counter.util';
import { ICardDuplicationService } from '../../interfaces/cards/card-duplication.interface';

@injectable()
export class CardProcessorService implements ICardProcessorService {
  private logger = pino({
    name: CardProcessorService.name,
    timestamp: pino.stdTimeFunctions.isoTime,
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        ignore: 'pid,hostname',
      },
    },
  });

  constructor(
    @inject(TYPES.CardRetriesService) private readonly cardRetriesService: ICardRetriesService,
    @inject(TYPES.CardDuplicationService) private cardDuplicationService: ICardDuplicationService,
    @inject(TYPES.KafkaEventBrokerProvider) private readonly kafkaEventBroker: IKafkaEventBroker,
  ) {}
  
  async approve(cardProcessor: ICardIssuePayload): Promise<void> {
    this.logger.info(`Approving card request: ${JSON.stringify(cardProcessor)}`);
    const card = await this.cardRetriesService.processWithRetries(cardProcessor);

    if (!card) {      
      return; 
    }

    this.publishCardIssued(card, cardProcessor.source);
  }

  isDuplicatedEvent(eventId: number): boolean {
    return this.cardDuplicationService.isProcessed(String(eventId));
  }

  markEventAsProcessed(eventId: number): void {
    this.cardDuplicationService.markProcessed(String(eventId), 1);
    this.logger.info(`Event lifecycle completed and saved to idempotency store: ${eventId}`);
  }

  private publishCardIssued(card: ICardEmission, source: string): void {
    const payload: IKafkaCloudEvent<ICardEmission> = {
      id: EventCounterUtil.getInstance().next(),
      type: KAFKA_TOPICS.CARD_ISSUED,
      source,
      data: {
        ...card,
        error: card.error || undefined,
      },
      specversion: '1.0',
      time: new Date().toISOString(),
    };

    this.kafkaEventBroker.publish(KAFKA_TOPICS.CARD_ISSUED, payload);
  }
}
