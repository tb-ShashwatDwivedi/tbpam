import React from 'react';
import { Box, Text, Flex } from '@radix-ui/themes';
import { Link, useResolvedPath, useMatch } from 'react-router-dom';

const useRouteMatch = (pattern = "") => {
  const resolved = useResolvedPath(pattern);
  const match = useMatch({ path: resolved.pathname, end: false });
  return match || { url: resolved.pathname }; // mimic old shape
};

const linkStyles = {
  padding: '0.15rem 2rem',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
  fontSize: '1rem',
  color: 'inherit',
  opacity: 0.65,
  transition: 'opacity 0.2s ease',
};

const activeLinkStyles = {
  borderBottom: '2px solid currentColor',
  opacity: 1,
};

const scrollContainerStyles = {
  overflowX: 'auto',
  scrollbarWidth: 'none',
  msOverflowStyle: 'none',
};

const Header = ({ headerOptions, activeTab, setActiveTab }) => {
  const { url } = useRouteMatch(); // still same naming ✅

  return (
    <Box mb="3">
      <Flex align="center" style={scrollContainerStyles}>
        {headerOptions.length === 1 ? (
          <Link
            key={headerOptions[0]?.id}
            to={'#'}
            style={{
              ...linkStyles,
              ...(activeTab === headerOptions[0]?.key ? activeLinkStyles : {}),
            }}
          >
            <Text as="span">
              {headerOptions[0]?.label.charAt(0).toUpperCase() +
                headerOptions[0]?.label.slice(1)}
            </Text>
          </Link>
        ) : (
          headerOptions.map(({ id, key, label }) => (
            <Link
              key={id}
              to={`${url}/${key}`}
              onClick={() => {
                console.log('id, key, label', id, key, label);
                setActiveTab(key);
              }}
              style={{
                ...linkStyles,
                ...(activeTab === key ? activeLinkStyles : {}),
              }}
            >
              <Text as="span">
                {label.charAt(0).toUpperCase() + label.slice(1)}
              </Text>
            </Link>
          ))
        )}
      </Flex>
    </Box>
  );
};

export default Header;
