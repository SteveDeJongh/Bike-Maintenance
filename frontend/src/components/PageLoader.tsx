import { Center, Loader, type LoaderProps } from '@mantine/core'

// A page's (or a page-level tab's) loading state: the spinner centred
// horizontally in the content area, with some room under the header. Not
// centred vertically in the viewport, which would make it jump between
// short and tall layouts. Inline spinners (in cards, modals, buttons) stay
// bare Loaders.
export default function PageLoader(props: LoaderProps) {
  return (
    <Center py="xl">
      <Loader {...props} />
    </Center>
  )
}
