// Evaluate only the merge and reviews returned by GitHub. A new commit must
// receive a new approval, even if a previous review was never dismissed.
export function approvedMerge({owner,repo,sha,pr,reviews}) {
  if(pr?.base?.repo?.full_name!==repo || pr?.base?.ref!=='main' || !pr.merged_at ||
      pr.merge_commit_sha!==sha || pr.merged_by?.login!==owner || !pr.head?.sha) return false
  if(pr.user?.login===owner && pr.head.repo?.full_name===repo) return true
  const review=reviews.filter(r=>r.user?.login===owner &&
    ['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state)).at(-1)
  return review?.state==='APPROVED' && review.commit_id===pr.head.sha
}
