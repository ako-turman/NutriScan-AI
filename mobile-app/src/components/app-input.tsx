import {
    StyleSheet,
    Text,
    TextInput,
    View,
    type TextInputProps,
} from 'react-native';

type AppInputProps = TextInputProps & {
  label: string;
  error?: string;
};

export default function AppInput({
  label,
  error,
  style,
  accessibilityLabel,
  placeholderTextColor = '#89616F',
  ...inputProps
}: AppInputProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>

      <TextInput
        {...inputProps}
        accessibilityLabel={accessibilityLabel ?? label}
        placeholderTextColor={placeholderTextColor}
        style={[
          styles.input,
          style,
          error ? styles.inputError : null,
        ]}
      />

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
  },
  label: {
    marginBottom: 10,
    color: '#51172C',
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    minHeight: 52,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6CAD5',
    borderRadius: 16,
    padding: 16,
    fontSize: 16,
    color: '#51172C',
  },
  inputError: {
    borderColor: '#A12036',
  },
  error: {
    color: '#A12036',
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
});