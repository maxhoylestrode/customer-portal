import { useEffect, useState } from 'react';
import api from '../api';

// Every internal account (admin, staff AND sales), e.g. for lead owners.
// useStaffUsers() is the tasks version, which leaves sales out.
let cache = null;
let inflight = null;

function load() {
  if (cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = api
      .get('/users')
      .then((r) => {
        cache = Array.isArray(r.data) ? r.data : [];
        return cache;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export default function useTeamUsers() {
  const [users, setUsers] = useState(cache || []);
  useEffect(() => {
    let alive = true;
    load()
      .then((list) => alive && setUsers(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return users;
}
