import { EyeOff } from 'lucide-react'
import { Row, RowList } from '../../../components/stage'

/** The AdminHome `extraAreas` group: one row into /admin/visibility. */
export function VisibilityArea() {
  return <RowList title="Visibility and security">
    <Row icon={<EyeOff />} title="What members can see" meta="Calendar details, contact details and your devices" to="/admin/visibility" />
  </RowList>
}
