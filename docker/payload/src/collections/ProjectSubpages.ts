import type { CollectionConfig } from 'payload'

export const ProjectSubpages: CollectionConfig = {
  slug: 'project-subpages',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'project', 'slug', 'updatedAt'],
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
      name: 'project',
      type: 'relationship',
      relationTo: 'projects',
      required: true,
    },
    {
      name: 'content',
      type: 'richText',
    },
  ],
}
