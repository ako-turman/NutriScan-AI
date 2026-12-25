import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type Product } from '@/data/products';

type ProductCardProps = {
  product: Product;
  onPress: () => void;
};

export default function ProductCard({
  product,
  onPress,
}: ProductCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Открыть продукт: ${product.name}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.body}>
        <Text style={styles.name}>{product.name}</Text>

        <Text style={styles.info}>
          {product.calories} ккал на 100 г
        </Text>
      </View>

      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    marginBottom: 12,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    color: '#51172C',
    fontSize: 18,
    fontWeight: '600',
    flexShrink: 1,
  },
  info: {
    color: '#89616F',
    fontSize: 14,
    marginTop: 8,
  },
  arrow: {
    color: '#721332',
    fontSize: 30,
    marginLeft: 12,
  },
  pressed: {
    opacity: 0.75,
  },
});