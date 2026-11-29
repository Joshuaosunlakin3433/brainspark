import {Progress50Icon} from '@sanity/icons/Progress50'
import {defineField, defineType} from 'sanity'

// Learner app state, not content (AGENTS.md §8). One document per (learner, lesson),
// id `progress-<clerkUserId>-<lessonId>`, written only by the web app's POST
// /api/progress with a server-side write token. Ids are plain strings, not references,
// so content stays independent of learner state. Kept out of the Context MCP filter.
export const progress = defineType({
  name: 'progress',
  title: 'Learner progress',
  type: 'document',
  icon: Progress50Icon,
  readOnly: true,
  fields: [
    defineField({
      name: 'userId',
      title: 'Clerk user id',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({name: 'lessonId', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'courseId', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'positionSeconds',
      title: 'Resume position (seconds)',
      type: 'number',
      validation: (rule) => rule.min(0).integer(),
    }),
    defineField({
      name: 'maxPositionSeconds',
      title: 'Furthest point reached (seconds)',
      type: 'number',
      description: 'Never decreases; drives the watch-time course percentage.',
      validation: (rule) => rule.min(0).integer(),
    }),
    defineField({name: 'durationSeconds', type: 'number', validation: (rule) => rule.min(0)}),
    defineField({name: 'completed', type: 'boolean', initialValue: false}),
    defineField({name: 'completedAt', type: 'datetime'}),
    defineField({name: 'updatedAt', type: 'datetime'}),
  ],
  preview: {
    select: {
      userId: 'userId',
      lessonId: 'lessonId',
      completed: 'completed',
      position: 'positionSeconds',
    },
    prepare: ({userId, lessonId, completed, position}) => ({
      title: lessonId ?? 'Unknown lesson',
      subtitle: [userId, completed ? 'completed' : `at ${position ?? 0}s`].join(' · '),
    }),
  },
})
