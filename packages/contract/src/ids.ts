// The shape of the ids that appear in addresses.
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/
const BLOCK = /^[a-z0-9][a-z0-9-]{0,63}$/

export const isWorkstreamId = (id: string) => SLUG.test(id)
export const isBlockId = (id: string) => BLOCK.test(id)
