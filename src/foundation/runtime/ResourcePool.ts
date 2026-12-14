export type Resource = { dispose(): void } | { close(): void }
export type Owner = object

/** Owners are sets, not counters: repeated retain/release is idempotent. */
export class ResourcePool {
  private entries = new Map<Resource, Set<Owner>>()
  private owners = new Map<Owner, Set<Resource>>()
  retain(owner: Owner, resource: Resource) {
    let owners = this.entries.get(resource)
    if (!owners) this.entries.set(resource, owners = new Set())
    owners.add(owner)
    let resources = this.owners.get(owner)
    if (!resources) this.owners.set(owner, resources = new Set())
    resources.add(resource)
    return resource
  }
  release(owner: Owner, resource: Resource) {
    const owners = this.entries.get(resource)
    if (!owners?.delete(owner)) return
    const resources = this.owners.get(owner)
    resources?.delete(resource)
    if (!resources?.size) this.owners.delete(owner)
    if (!owners.size) {
      this.entries.delete(resource)
      if ('dispose' in resource) resource.dispose()
      else resource.close()
    }
  }
  disposeOwner(owner: Owner) {
    for (const resource of [...(this.owners.get(owner) ?? [])]) this.release(owner, resource)
  }
  get size() { return this.entries.size }
  get ownerCount() { return this.owners.size }
}
