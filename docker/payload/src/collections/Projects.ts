import type { CollectionConfig } from 'payload'

export const Projects: CollectionConfig = {
  slug: 'projects',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'updatedAt'],
  },
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
    },
    {
      name: 'githubRepo',
      type: 'text',
      label: 'GitHub Repository URL',
      admin: {
        description: 'The GitHub repository associated with this project.',
        placeholder: 'https://github.com/owner/repository',
      },
    },
    {
      name: 'content',
      type: 'richText',
    },
    {
      name: 'subpages',
      type: 'join',
      collection: 'project-subpages',
      on: 'project',
    },
  ],
}
