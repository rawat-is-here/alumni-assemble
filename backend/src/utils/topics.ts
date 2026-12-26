import { requesttype } from '@prisma/client';
import { z } from 'zod';

const HELP_TOPICS = [
  'Resume Reviews',
  'Placement Preparation',
  'Higher Studies',
  'Startups & Entrepreneurship',
  'Open for Hiring',
  'Domain / Career Switch',
] as const;

type HelpTopic = (typeof HELP_TOPICS)[number];

const topicSchema = z.enum(HELP_TOPICS);

const TOPIC_TO_REQUEST_TYPE: Record<HelpTopic, requesttype> = {
  'Resume Reviews': requesttype.resume_reviews,
  'Placement Preparation': requesttype.placement_preparation,
  'Higher Studies': requesttype.higher_studies,
  'Startups & Entrepreneurship': requesttype.startups_entrepreneurship,
  'Open for Hiring': requesttype.open_for_hiring,
  'Domain / Career Switch': requesttype.domain_career_switch,
};

const REQUEST_TYPE_TO_TOPIC: Record<requesttype, HelpTopic> = {
  [requesttype.resume_reviews]: 'Resume Reviews',
  [requesttype.placement_preparation]: 'Placement Preparation',
  [requesttype.higher_studies]: 'Higher Studies',
  [requesttype.startups_entrepreneurship]: 'Startups & Entrepreneurship',
  [requesttype.open_for_hiring]: 'Open for Hiring',
  [requesttype.domain_career_switch]: 'Domain / Career Switch',
};

const toRequestType = (topic: HelpTopic): requesttype => {
  return TOPIC_TO_REQUEST_TYPE[topic];
};

const fromRequestType = (type: requesttype): HelpTopic => {
  return REQUEST_TYPE_TO_TOPIC[type];
};

export {
  HELP_TOPICS,
  topicSchema,
  TOPIC_TO_REQUEST_TYPE,
  REQUEST_TYPE_TO_TOPIC,
  toRequestType,
  fromRequestType,
};
export type { HelpTopic };
